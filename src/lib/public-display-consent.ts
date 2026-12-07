export function consentAfterEdit(
  enabled: boolean,
  previous: { publicDisplayConsent: boolean; name: string | null; notes: string },
  input: { publicDisplayConsent?: boolean; name?: string; notes?: string },
): boolean {
  return (
    enabled &&
    (input.publicDisplayConsent === true ||
      (input.publicDisplayConsent === undefined &&
        previous.publicDisplayConsent &&
        (input.name === undefined || input.name === previous.name) &&
        (input.notes === undefined || input.notes === previous.notes)))
  );
}
