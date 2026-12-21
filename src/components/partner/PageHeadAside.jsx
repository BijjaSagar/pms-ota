// Lets a section put its buttons or status on the right of the page heading
// (Property Information shows the open section as its heading, so the section
// doesn't repeat its own title). Without a slot the content renders in place.
import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

export const PageHeadSlotContext = createContext(null);

export function PageHeadAside({ children }) {
  const slot = useContext(PageHeadSlotContext);
  if (slot) return createPortal(children, slot);
  return <div className="pii-head-aside-inline">{children}</div>;
}
