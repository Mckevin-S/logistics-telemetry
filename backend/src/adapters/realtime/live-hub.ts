import { Observable, Subject } from 'rxjs';
import { LiveEvent, LivePublisher } from '../../application/ports';

/** Diffuse les événements temps réel à tous les tableaux de bord connectés. */
export class LiveHub implements LivePublisher {
  private readonly subject = new Subject<LiveEvent>();

  publish(event: LiveEvent): void {
    this.subject.next(event);
  }

  get events(): Observable<LiveEvent> {
    return this.subject.asObservable();
  }
}
