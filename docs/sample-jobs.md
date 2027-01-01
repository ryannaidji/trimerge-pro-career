# Sample jobs

**Author:** Ryan Naidji
**Date:** 2026-12-15

`apps/api/src/scripts/seed-jobs.ts` replaces **every** job with 10 realistic TriMerge postings, owned by a recruiter account. It is meant for local and demo databases.

```bash
docker compose exec api node dist/scripts/seed-jobs.js --replace
# another owner:
docker compose exec -e SEED_EMPLOYER_EMAIL=recruiter@example.com api node dist/scripts/seed-jobs.js --replace
```

Deleting jobs also deletes their applications, saved jobs and AI scores (foreign keys cascade), so the script stops unless `--replace` is given.

| Job | Location | Type | Experience | Pay |
|---|---|---|---|---|
| Functional Analyst – Senior (U.S. Air Force PRPS) | Dayton, OH | Full-time, on site | Senior | not stated |
| Cybersecurity Analyst (RMF) | Arlington, VA | Full-time, hybrid | Mid | $105,000–$125,000 a year |
| Grants Accountant | Tallahassee, FL | Full-time, hybrid | Mid | $62,000–$75,000 a year |
| Administrative Assistant | Tampa, FL | Part-time, on site | No experience | $18–$21 an hour |
| Emergency Management Planner | Miami, FL | Full-time, on site | Mid | $68,000–$82,000 a year |
| Procurement Specialist | San Antonio, TX | Contract, on site | Mid | $38–$45 an hour |
| Data Analyst – Power BI | Remote | Full-time, remote | Entry | $65,000–$78,000 a year |
| Program Manager – Federal IT | Washington, DC | Full-time, hybrid | Senior | $135,000–$155,000 a year |
| Civil Engineer – Infrastructure | Orlando, FL | Full-time, on site | Mid | $80,000–$95,000 a year |
| Health Program Coordinator | Atlanta, GA | Full-time, on site | Entry | $52,000–$60,000 a year |

The Functional Analyst posting is TriMerge's real text. Its "To Apply: send your resume to careers@TriMergeConsulting.com" lines are left out because candidates apply with the Apply button on the site. The nine others are realistic examples written for the demo. Posting dates are spread over the last 20 days so the "Date posted" filter has something to show.

Running the Playwright tests adds test jobs again (titles ending with a run number); run the script afterwards to get back to the 10 postings.
