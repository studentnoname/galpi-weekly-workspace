import { AppError } from '../domain/model';
/**
 * Chain of Responsibility: Firebase 로그인 오류 코드를 앱 오류로 변환한다.
 * 각 처리자는 자기 코드만 처리하고, 아니면 다음 처리자에게 넘긴다.
 * 새 오류 종류는 처리자를 하나 추가해 체인에 연결하면 되며 Adapter는 바꾸지 않는다.
 */
export interface AuthErrorHandler {
  setNext(next: AuthErrorHandler): AuthErrorHandler;
  handle(code: string | undefined): AppError;
}
export abstract class BaseAuthErrorHandler implements AuthErrorHandler {
  private next: AuthErrorHandler | null = null;
  setNext(next: AuthErrorHandler) {
    this.next = next;
    return next;
  }
  handle(code: string | undefined): AppError {
    if (this.canHandle(code)) return this.translate();
    if (this.next) return this.next.handle(code);
    return new AppError('이메일 또는 비밀번호가 맞지 않아요', 'auth');
  }
  protected abstract canHandle(code: string | undefined): boolean;
  protected abstract translate(): AppError;
}
export class NetworkErrorHandler extends BaseAuthErrorHandler {
  protected canHandle(code: string | undefined) {
    return code === 'auth/network-request-failed';
  }
  protected translate() {
    return new AppError('연결하지 못했어요. 네트워크 상태를 확인해 주세요.', 'network');
  }
}
export class RateLimitHandler extends BaseAuthErrorHandler {
  protected canHandle(code: string | undefined) {
    return code === 'auth/too-many-requests';
  }
  protected translate() {
    return new AppError('잠시 후 다시 시도해 주세요.', 'auth');
  }
}
/** 체인의 마지막: 나머지 모든 실패를 같은 문구로 안내해 계정 존재 여부를 노출하지 않는다. */
export class CredentialFallbackHandler extends BaseAuthErrorHandler {
  protected canHandle() {
    return true;
  }
  protected translate() {
    return new AppError('이메일 또는 비밀번호가 맞지 않아요', 'auth');
  }
}
export function createAuthErrorChain(): AuthErrorHandler {
  const head = new NetworkErrorHandler();
  head.setNext(new RateLimitHandler()).setNext(new CredentialFallbackHandler());
  return head;
}
