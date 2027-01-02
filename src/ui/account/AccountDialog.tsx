import { Dialog } from '../Dialog';
import { TEXT } from '../../i18n/en';
import { SignInForms } from './SignInForms';
import { SignedInPanel } from './SignedInPanel';
import type { AccountSession } from './useAccount';

interface Props { session: AccountSession; localProfileId: string; onClose: () => void }

export function AccountDialog({ session, localProfileId, onClose }: Props) {
  return (
    <Dialog title={TEXT.account.title} onClose={onClose}>
      {session.account
        ? <SignedInPanel session={session} account={session.account} localProfileId={localProfileId} />
        : <SignInForms onSignedIn={session.signedIn} />}
    </Dialog>
  );
}
