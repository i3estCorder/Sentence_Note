import { Cloud } from 'lucide-react'
import { signInPath, signOutPath, type CloudUser } from '../services/cloudSync'

const buttonClass = 'cursor-pointer rounded-lg border border-current px-3 py-1.5 text-xs font-semibold disabled:opacity-50'

interface Props {
  user: CloudUser | null
  status: string
  pending: boolean
  cacheError: boolean
  canImport: boolean
  onImport: () => void
  onSync: () => void
}

export function CloudSyncPanel({ user, status, pending, cacheError, canImport, onImport, onSync }: Props) {
  const syncMessage = status === 'error' ? '동기화 실패 · 자동으로 다시 시도합니다'
    : status === 'syncing' || status === 'connecting' ? '클라우드 연결 중…'
    : pending ? '업로드 대기 중…' : '동기화 완료'

  return (
    <details className="mb-4 rounded-xl border border-[#dedad0] px-3 py-2 text-sm dark:border-[#283d36]">
      <summary className="cursor-pointer">
        <Cloud className="mr-2 inline-block size-4" />클라우드 동기화
        {user && <span className="ml-2 text-xs" role="status">{syncMessage}</span>}
      </summary>
      {user ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="break-all">{user.email}</span>
          {canImport && <button type="button" className={buttonClass} onClick={onImport}>이 브라우저의 기존 문장 가져오기</button>}
          <button type="button" className={buttonClass} onClick={onSync} disabled={status === 'syncing'}>지금 동기화</button>
          {!(cacheError && pending) &&
            <a className={buttonClass} href={signOutPath} target="_top">로그아웃</a>}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a className={buttonClass} href={signInPath} target="_top">ChatGPT 계정으로 로그인</a>
        </div>
      )}
      {cacheError && <p className="mt-2 text-xs" role="alert">기기에 저장하지 못했습니다. 페이지를 닫기 전에 동기화 상태를 확인해 주세요.</p>}
    </details>
  )
}
