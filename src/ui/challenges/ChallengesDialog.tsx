import { useEffect, useState } from 'react';
import type { ChallengeInfo } from '../../../shared/contract';
import { api } from '../../api/endpoints';
import { TEXT } from '../../i18n/en';
import { Dialog } from '../Dialog';
import { errorText } from '../account/helpers';
import { challengeName } from './helpers';

const T = TEXT.challenges;

interface Props { onOpen: (scene: unknown) => void; onClose: () => void }

export function ChallengesDialog({ onOpen, onClose }: Props) {
  const [list, setList] = useState<ChallengeInfo[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.challenges().then(setList, (failure) => setError(errorText(failure)));
  }, []);

  const open = async (id: string) => {
    try {
      onOpen((await api.challenge(id)).scene);
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  return (
    <Dialog title={T.title} onClose={onClose}>
      <p>{T.intro}</p>
      {error && <p className="dialog-error" role="alert">{error}</p>}
      {!list && !error && <p role="status">{T.loading}</p>}
      {list?.length ? (
        <ul className="dialog-list">
          {list.map((challenge) => (
            <li key={challenge.id}>
              <span><strong>{challengeName(challenge)}</strong> · {T.groups[challenge.group]}</span>
              <button type="button" onClick={() => void open(challenge.id)}>{T.open}</button>
            </li>
          ))}
        </ul>
      ) : null}
    </Dialog>
  );
}
