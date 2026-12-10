export class HenrikMissingApiKeyError extends Error {
  constructor(reason = "HENRIKDEV_API_KEY is not set. Add it to .env.local and restart the worker.") {
    super(reason)
    this.name = "HenrikMissingApiKeyError"
  }
}

export class HenrikNotFoundError extends Error {
  constructor(public readonly path: string) {
    super(`HenrikDev resource not found: ${path}`)
    this.name = "HenrikNotFoundError"
  }
}

export class HenrikShapeChangedError extends Error {
  constructor(
    public readonly endpoint: string,
    public readonly fieldPath: string,
    detail: string,
  ) {
    super(`HenrikDev ${endpoint} response shape changed at "${fieldPath}": ${detail}`)
    this.name = "HenrikShapeChangedError"
  }
}

export class HenrikUpstreamDownError extends Error {
  constructor(
    public readonly path: string,
    public readonly status: number | null,
    detail: string,
  ) {
    super(`HenrikDev upstream unavailable (${status ?? "network"}) for ${path}: ${detail}`)
    this.name = "HenrikUpstreamDownError"
  }
}
