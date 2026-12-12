export interface ICommandResponse<T> {
    code?: string;
    isOk: boolean;
    failureStatus?: 404 | 503;
    message?: string;
    response?: T;
}
