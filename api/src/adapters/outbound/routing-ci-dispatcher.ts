import type { CiDispatcher, CiRepo, DispatchInput, DispatchResult } from "@/application/ports/ci-dispatcher";
import type { CheckPayload } from "@/domain/pr-gate";

/** Elige el adaptador según el proveedor del repo. Lo que no es GitLab va al de GitHub, que explica qué no se soporta. */
export class RoutingCiDispatcher implements CiDispatcher {
  constructor(
    private readonly github: CiDispatcher,
    private readonly gitlab: CiDispatcher,
  ) {}

  private for(repo: CiRepo): CiDispatcher {
    return repo.provider === "gitlab" ? this.gitlab : this.github;
  }

  resolveRef(repo: CiRepo, ref: string): Promise<string> {
    return this.for(repo).resolveRef(repo, ref);
  }
  dispatch(repo: CiRepo, input: DispatchInput): Promise<DispatchResult> {
    return this.for(repo).dispatch(repo, input);
  }
  publishCheck(repo: CiRepo, check: CheckPayload): Promise<void> {
    return this.for(repo).publishCheck(repo, check);
  }
}
