import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { DomainError } from '../../domain/errors';

const STATUS = { INVALID: HttpStatus.BAD_REQUEST, NOT_FOUND: HttpStatus.NOT_FOUND, CONFLICT: HttpStatus.CONFLICT } as const;
const TITLE = { INVALID: 'Requête invalide', NOT_FOUND: 'Introuvable', CONFLICT: 'Conflit' } as const;

/** Réponses d'erreur au format Problem Details (RFC 7807), avec la liste des problèmes en français. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let title = 'Erreur interne';
    let errors = ['Une erreur inattendue est survenue.'];

    if (exception instanceof DomainError) {
      status = STATUS[exception.code];
      title = TITLE[exception.code];
      errors = exception.errors;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      title = status === 404 ? 'Introuvable' : 'Requête invalide';
      errors = [status === 404 ? "Cette adresse ne correspond à aucune ressource de l'API." : 'Le corps de la requête est illisible.'];
    } else {
      console.error(exception);
    }

    response
      .status(status)
      .type('application/problem+json')
      .json({ type: 'about:blank', title, status, detail: errors.join(' '), errors });
  }
}
