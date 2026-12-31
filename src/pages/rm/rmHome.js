// Where a signed-in Relationship Manager belongs: the first sign-in page while the password is still the
// temporary one from the Super Admin, else the RM console.
export const rmHome = (rm) => (rm?.mustChangePassword ? '/rm/first-sign-in' : '/rm');
