export function getVenueInitial(name: string) {
  const letter = name.match(/\p{L}\p{M}*/u)?.[0] ?? "R";
  const uppercase = letter.toUpperCase();
  return /^\p{L}\p{M}*$/u.test(uppercase) ? uppercase : letter;
}
