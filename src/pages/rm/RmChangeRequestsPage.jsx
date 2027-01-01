// RM Change requests (/rm/change-requests): edits of the RM's live hotels, and hotels sent back for changes,
// with the same screens as the Super Admin. Only the RM's own hotels.
import { useRmAuth } from '../../lib/context/RmAuthContext.jsx';
import { ChangeRequestsWorkspace } from '../super-admin/ChangeRequestsPage.jsx';
import { RmApprovalsApi, RmReviewFrame } from './RmReviewShell.jsx';

export default function RmChangeRequestsPage() {
  const { isAuthenticated, admin } = useRmAuth();
  return (
    <RmApprovalsApi>
      <ChangeRequestsWorkspace
        ready={isAuthenticated && !admin?.mustChangePassword}
        canEdit
        renderShell={(shell, children) => (
          <RmReviewFrame
            title="Change requests"
            eyebrow="RM · Change requests"
            intro="Changes partners made to your live hotels, and hotels you sent back for fixes."
            shell={shell}
          >
            {children}
          </RmReviewFrame>
        )}
      />
    </RmApprovalsApi>
  );
}
