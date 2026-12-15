import type { Firestore } from 'firebase/firestore';
import type { WorkspaceRepository } from '../application/ports';
import { FirestoreWorkspaceRepository } from './firestore-repository';
import { LoggingRepository, type Diagnostic } from './logging-repository';
import { MemoryRepository } from './memory-repository';
/**
 * Factory Method: 저장소를 만드는 공통 과정(진단 Decorator로 감싸기)은 Creator가 고정하고,
 * 어떤 구체 저장소를 만들지는 하위 클래스의 팩토리 메서드 createBase()가 정한다.
 * 화면은 구체 저장소 클래스를 알지 않고 create(uid)만 호출한다.
 */
export abstract class RepositoryCreator {
  constructor(private diagnostic?: Diagnostic) {}
  create(uid: string): WorkspaceRepository {
    return new LoggingRepository(this.createBase(uid), this.diagnostic);
  }
  protected abstract createBase(uid: string): WorkspaceRepository;
}
/** 실제 앱: 사용자 UID 경로의 Firestore 저장소 */
export class FirestoreRepositoryCreator extends RepositoryCreator {
  constructor(
    private db: Firestore,
    diagnostic?: Diagnostic,
  ) {
    super(diagnostic);
  }
  protected createBase(uid: string) {
    return new FirestoreWorkspaceRepository(this.db, uid);
  }
}
/** 단위 테스트: 같은 조립 과정을 거친 메모리 저장소 */
export class MemoryRepositoryCreator extends RepositoryCreator {
  readonly created: MemoryRepository[] = [];
  protected createBase() {
    const repo = new MemoryRepository();
    this.created.push(repo);
    return repo;
  }
}
