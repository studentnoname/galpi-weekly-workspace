import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  X,
  type LucideIcon,
} from 'lucide-react';
import { addDays, shortDate } from '../domain/dates';
import { AppError, canCollapse, ConflictError, errorMessage } from '../domain/model';
export function IconButton({
  icon: Icon,
  label,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`icon-button ${className}`}
      {...props}
    >
      <Icon size={20} strokeWidth={1.65} />
      <span className="tooltip" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <div className={`brand ${large ? 'brand-large' : ''}`}>
      <svg viewBox="0 0 32 38" width="27" height="32" aria-hidden="true">
        <path d="M3 1h26v35L16 27 3 36Z" fill="currentColor" />
        <path d="M10 9h12M10 15h8" stroke="var(--paper)" strokeWidth="2" />
      </svg>
      <span>
        갈피<span className="brand-dot">.</span>
      </span>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  color,
  className = '',
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  color?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef(
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  useEffect(() => {
    const element = ref.current!;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      opener.current?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-label={title}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{ borderTopColor: color }}
    >
      <div className="modal-heading">
        <h2 className="sr-only">{title}</h2>
        <IconButton icon={X} label="닫기" onClick={onClose} />
      </div>
      {children}
    </dialog>
  );
}
export function CollapsibleBody({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false),
    collapsible = canCollapse(text);
  return (
    <div>
      <p className={collapsible && !expanded ? 'history-body clamped' : 'history-body'}>{text}</p>
      {collapsible && (
        <button
          className="text-button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? '접기' : '자세히 보기'}
        </button>
      )}
    </div>
  );
}
async function copyInput(text: string) {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through when the browser does not allow the asynchronous API.
    }
  }
  const opener = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  try {
    field.focus();
    field.select();
    return document.execCommand('copy');
  } finally {
    field.remove();
    if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
  }
}
export function Failure({
  error,
  onRetry,
  input,
  onRebase,
}: {
  error: unknown;
  onRetry: () => void;
  input?: string;
  onRebase?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  useEffect(() => {
    setCopied(false);
    setCopyFailed(false);
  }, [error, input]);
  if (!error) return null;
  const conflict = error instanceof ConflictError;
  const retryable = !(error instanceof AppError) || error.code === 'network';
  return (
    <div role="alert" className={`failure ${conflict ? 'conflict' : ''}`}>
      <div className="failure-title">
        <AlertCircle size={18} />
        <span>{errorMessage(error)}</span>
      </div>
      {conflict ? (
        <>
          <div className="conflict-columns">
            <div>
              <small>
                최신 기록 <span className="mono">r{error.latest.revision}</span>
              </small>
              <p>
                {'text' in error.latest
                  ? error.latest.text
                  : `${error.latest.title}\n${error.latest.solution}`}
              </p>
            </div>
            <div>
              <small>내 입력</small>
              <p>{input}</p>
            </div>
          </div>
          <div className="actions">
            <IconButton icon={Pencil} label="최신 기록에서 다시 수정" onClick={onRebase} />
            <IconButton
              icon={Copy}
              label="내 입력 복사"
              onClick={async () => {
                try {
                  const success = await copyInput(input ?? '');
                  setCopied(success);
                  setCopyFailed(!success);
                } catch {
                  setCopied(false);
                  setCopyFailed(true);
                }
              }}
            />
            {copied && <small role="status">복사했어요</small>}
            {copyFailed && (
              <small role="status">복사하지 못했어요. 내 입력을 직접 선택해 복사해 주세요.</small>
            )}
          </div>
        </>
      ) : retryable ? (
        <button type="button" className="text-button" onClick={onRetry}>
          다시 시도
        </button>
      ) : null}
    </div>
  );
}
export function Skeleton() {
  return (
    <div className="skeletons" role="status" aria-label="불러오는 중">
      <div />
      <div />
      <div />
    </div>
  );
}
export function CalendarPicker({
  selected,
  onSelect,
  onClose,
}: {
  selected: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const [month, setMonth] = useState(selected.slice(0, 7));
  const first = `${month}-01`,
    offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const shift = (amount: number) => {
    const d = new Date(`${first}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + amount);
    setMonth(d.toISOString().slice(0, 7));
  };
  return (
    <Modal title="주 선택" className="calendar-modal" onClose={onClose}>
      <div className="calendar-heading">
        <IconButton icon={ChevronLeft} label="이전 달" onClick={() => shift(-1)} />
        <strong className="mono">{month.replace('-', '.')}</strong>
        <IconButton icon={ChevronRight} label="다음 달" onClick={() => shift(1)} />
      </div>
      <div className="calendar-grid">
        {['월', '화', '수', '목', '금', '토', '일'].map((day) => (
          <span key={day} className="calendar-weekday">
            {day}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => addDays(first, i - offset)).map((date) => (
          <button
            type="button"
            key={date}
            aria-label={`${Number(date.slice(8))} · ${date} 주 선택`}
            aria-pressed={date === selected}
            className={`${date.slice(0, 7) !== month ? 'muted' : ''} ${date === selected ? 'selected' : ''}`}
            onClick={() => {
              onSelect(date);
              onClose();
            }}
          >
            {Number(date.slice(8))}
          </button>
        ))}
      </div>
      <p className="calendar-selected mono">{shortDate(selected)}</p>
    </Modal>
  );
}
