'use client';
import { useEffect } from 'react';
import { Prefs } from '@/lib/app';
import { reportJs } from '@/lib/errors';
import { Loading } from '@/components/ui';

/** Hiện khi giao diện hỏng giữa chừng, thay cho trang trắng. */
export default function Crash({ error }: { error: Error }) {
  useEffect(() => reportJs(error), [error]);
  return <Prefs><div className="app"><main><div className="scr"><Loading error={error} retry={() => location.reload()} /></div></main></div></Prefs>;
}
