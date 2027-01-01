// Super Admin Portal: Partner Approvals + Change Requests (/api/v1/super-admin/property-approvals, /change-requests).
// Every call goes through superAdminApi (superAdminAuth.js): in-memory Bearer token, refreshed through the
// HttpOnly refresh cookie. The same screens run in the RM console with rmApprovalsApi (rmConsole.js).
import { makeApprovalsApi } from './approvalsApi.js';
import { superAdminApi } from './superAdminAuth.js';
import { makeTestDeleteApi } from './testDelete.js';

export { makeApprovalsApi };

/** The Super Admin Portal's approvals API. */
export const saApprovalsApi = makeApprovalsApi({
  session: superAdminApi,
  approvals: '/super-admin/property-approvals',
  changes: '/super-admin/change-requests',
  filePrefix: '/super-admin/',
  console: 'super-admin',
  testDelete: makeTestDeleteApi(superAdminApi, '/super-admin/test-delete'),
});

// Named exports kept for existing callers (Super Admin shell counts).
export const listPropertyApprovals = saApprovalsApi.list;
export const getPropertyApproval = saApprovalsApi.get;
export const savePropertyReviewMarks = saApprovalsApi.saveMarks;
export const assignPropertyReview = saApprovalsApi.assign;
export const decidePropertyApproval = saApprovalsApi.decide;
export const revealPropertyField = saApprovalsApi.reveal;
export const approvalMediaPath = saApprovalsApi.mediaPath;
export const approvalDocumentPath = saApprovalsApi.documentPath;
export const toAdminFilePath = saApprovalsApi.toFilePath;
export const fetchAdminFile = saApprovalsApi.fetchFile;
export const listChangeRequests = saApprovalsApi.listChangeRequests;
export const getChangeRequest = saApprovalsApi.getChangeRequest;
export const getRequestedChange = saApprovalsApi.getRequestedChange;
export const decideRequestedChange = saApprovalsApi.decideRequestedChange;
export const decideChangeRequest = saApprovalsApi.decideChangeRequest;

/** Testing only: Delete buttons of the Super Admin Portal (see testDelete.js). */
export const saTestDeleteApi = makeTestDeleteApi(superAdminApi, '/super-admin/test-delete');
