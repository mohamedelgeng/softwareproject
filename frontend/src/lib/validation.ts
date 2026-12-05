/**
 * Client-side copies of backend rules, for immediate field messages (GEN-02).
 * The backend enforces the same rules regardless (GEN-13).
 */
export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < 8) problems.push("Use at least 8 characters.");
  if (!/[A-Za-z]/.test(password)) problems.push("Include at least one letter.");
  if (!/\d/.test(password)) problems.push("Include at least one digit.");
  return problems;
}
