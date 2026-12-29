/** Account income data is private to the application, not an authentication claim. */
export function tokenUserProfile(user:Record<string,unknown>){return Object.fromEntries(Object.entries(user).filter(([key])=>!key.startsWith('financial')));}
