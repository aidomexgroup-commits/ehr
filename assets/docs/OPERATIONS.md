# Operations and administration guide

## 1. Daily moderation workflow
1. Review pending submissions.
2. Check category, location, rent period, description and images.
3. Look for duplicates, suspiciously inconsistent details and misleading claims.
4. Approve, reject or request edits with a clear reason.
5. Review new user reports.
6. Record decisions in moderation history.
7. Follow up on urgent scam reports according to the support policy.

Moderators should not claim legal ownership or title verification unless ERIKOT PROPERTIES has a defined, evidence-backed process.

## 2. Listing lifecycle
Suggested states:
- Draft: advertiser editing; not public.
- Pending: submitted and awaiting review.
- Approved: eligible for public discovery.
- Rejected: not public; reason provided.
- Removed: taken down by moderation.
- Archived: advertiser no longer offers it.

Availability is separate:
- Available
- Occupied
- Unavailable

A stale-listing policy should be established (for example, periodic advertiser reconfirmation). Do not automatically mark a property available simply because its listing remains approved.

## 3. Support and user reports
Report reasons include scam, duplicate, inaccurate details, unavailable property, inappropriate content and other. Collect only the information necessary to investigate. Provide a support route and a process for urgent safety/fraud issues.

## 4. Monitoring
Monitor:
- Worker request volume, error rates and latency.
- D1 query failures and database capacity/usage.
- R2 storage and request volume.
- Failed login and Turnstile validation rates.
- Listing submission and moderation queue age.
- Image processing failures.
- Abuse reports and repeated advertiser complaints.

Avoid logging passwords, cookies, tokens, full contact forms or sensitive personal data.

## 5. Backups and recovery
Define D1 export/backup frequency and retention. Periodically test restoration into a non-production database. Define R2 object backup/versioning or replication expectations. A backup is not proven until restoration has been tested.

## 6. Incident response
For suspected account compromise, fraudulent listings, data exposure or service outage:
1. Record incident time and affected systems.
2. Restrict compromised accounts or disable affected functionality.
3. Preserve relevant logs without exposing secrets.
4. Assess data and user impact.
5. Restore service safely.
6. Notify affected parties/regulators when required by applicable law and policy.
7. Document root cause and corrective actions.

## 7. Admin access
Grant the least privilege required. Require MFA for administrators. Remove access promptly when staff leave. Review privileged accounts periodically. Use named accounts, not shared admin logins.

## 8. Content quality
Use consistent location names, categories and rent-period labels. Keep featured placements transparent. Do not allow paid promotion to override safety/moderation requirements.
