// RM Partner approvals (/rm/approvals): hotels of the RM's cities (one RM per hotel) that partners submitted or
// resubmitted. The same review screen as the Super Admin (field marks, request changes, approve, reject, full KYC
// with audit, report as suspicious); approve / reject follow the switches the Super Admin set for this RM.
import { useRmAuth } from '../../lib/context/RmAuthContext.jsx';
import { ApprovalsWorkspace } from '../super-admin/PropertyApprovalsPage.jsx';
import { RmApprovalsApi, RmReviewFrame } from './RmReviewShell.jsx';

export default function RmApprovalsPage() {
  const { isAuthenticated, admin } = useRmAuth();
  return (
    <RmApprovalsApi>
      <ApprovalsWorkspace
        ready={isAuthenticated && !admin?.mustChangePassword}
        canEdit
        renderShell={(shell, children) => (
          <RmReviewFrame
            title="Partner approvals"
            eyebrow="RM · Partner approvals"
            intro="Hotels of your cities waiting for a review. Check every field, then approve, ask for changes or reject."
            shell={shell}
          >
            {children}
          </RmReviewFrame>
        )}
      />
    </RmApprovalsApi>
  );
}
