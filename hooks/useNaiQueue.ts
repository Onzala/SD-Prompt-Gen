import { useEffect, useRef, useState } from 'react';

// NovelAI 同一帳號一次只處理一個請求，所以每次按下按鈕就排進佇列，依序在背景送出
export const MAX_NAI_JOBS = 10;

export interface NaiJob {
  id: number;
  label: string;
  status: 'waiting' | 'running' | 'failed';
  error?: string;
  sourceId?: number; // 放大時的來源結果，避免同一張重複送出
}

export type NaiTask = (signal: AbortSignal, warn: (msg: string) => void) => Promise<void>;

interface InternalJob extends NaiJob {
  task: NaiTask;
  controller: AbortController;
}

export function useNaiQueue(warn: (msg: string) => void) {
  const [jobs, setJobs] = useState<NaiJob[]>([]);
  const jobsRef = useRef<InternalJob[]>([]);
  const runningRef = useRef(false);
  const nextIdRef = useRef(1);
  const warnRef = useRef(warn);
  warnRef.current = warn;

  const sync = () => setJobs(jobsRef.current.map(({ id, label, status, error, sourceId }) => ({ id, label, status, error, sourceId })));
  const removeJob = (id: number) => { jobsRef.current = jobsRef.current.filter(j => j.id !== id); };

  const pump = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    for (let job = jobsRef.current.find(j => j.status === 'waiting'); job; job = jobsRef.current.find(j => j.status === 'waiting')) {
      job.status = 'running';
      sync();
      try {
        await job.task(job.controller.signal, msg => warnRef.current(msg));
        removeJob(job.id);
      } catch (e: any) {
        if (job.controller.signal.aborted || e?.message === 'GenerationCancelled') removeJob(job.id);
        else {
          job.status = 'failed';
          job.error = e?.message || '生成失敗';
        }
      }
      sync();
    }
    runningRef.current = false;
  };

  const enqueue = (label: string, task: NaiTask, sourceId?: number) => {
    if (jobsRef.current.filter(j => j.status !== 'failed').length >= MAX_NAI_JOBS) return;
    jobsRef.current.push({ id: nextIdRef.current++, label, task, sourceId, status: 'waiting', controller: new AbortController() });
    sync();
    void pump();
  };

  /** 等待中或失敗：直接移除；生成中：中止連線，由佇列自行收尾 */
  const cancel = (id: number) => {
    const job = jobsRef.current.find(j => j.id === id);
    if (!job) return;
    job.controller.abort();
    if (job.status !== 'running') removeJob(id);
    sync();
  };

  const retry = (id: number) => {
    const job = jobsRef.current.find(j => j.id === id);
    if (job?.status !== 'failed') return;
    job.status = 'waiting';
    job.error = undefined;
    job.controller = new AbortController();
    sync();
    void pump();
  };

  useEffect(() => () => {
    jobsRef.current.forEach(j => j.controller.abort());
    jobsRef.current = [];
  }, []);

  const pending = jobs.filter(j => j.status !== 'failed').length;
  return { jobs, pending, isFull: pending >= MAX_NAI_JOBS, enqueue, cancel, retry };
}
