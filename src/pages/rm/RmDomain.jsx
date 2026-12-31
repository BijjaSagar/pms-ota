// Wrapper for /rm/* routes: the Relationship Manager sign-in state (separate from the Super Admin Portal's).
import { Outlet } from 'react-router-dom';
import { RmAuthProvider } from '../../lib/context/RmAuthContext.jsx';

export default function RmDomain() {
  return (
    <RmAuthProvider>
      <Outlet />
    </RmAuthProvider>
  );
}
