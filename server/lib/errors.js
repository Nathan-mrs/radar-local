/** Erro de aplicação com status HTTP e um código estável para o front. */
export class AppError extends Error {
  constructor(message, { status = 500, code = 'ERRO', hint, link, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.hint = hint;
    this.link = link;
    this.details = details;
  }
  toJSON() {
    return { error: this.message, code: this.code, hint: this.hint, link: this.link, ...(this.details ? { details: this.details } : {}) };
  }
}
