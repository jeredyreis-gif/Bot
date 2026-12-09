export async function isGroupAdmin(sock, groupJid, userJid) {
  if (!groupJid.endsWith('@g.us')) return false;
  const metadata = await sock.groupMetadata(groupJid);
  return metadata.participants.some((p) => p.id === userJid && ['admin', 'superadmin'].includes(p.admin));
}
export async function isBotAdmin(sock, groupJid) {
  const metadata = await sock.groupMetadata(groupJid);
  return metadata.participants.some((p) => p.id === sock.user?.id && ['admin', 'superadmin'].includes(p.admin));
}
