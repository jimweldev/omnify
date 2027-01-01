import { AppWindow, Cookie, KeyRound, UserRound, type LucideIcon } from "lucide-react";
import type { CredentialKind } from "../lib/vault";

export const KIND_ICON: Record<CredentialKind, LucideIcon> = {
  login: UserRound,
  secret: KeyRound,
  client: AppWindow,
  cookies: Cookie,
};
