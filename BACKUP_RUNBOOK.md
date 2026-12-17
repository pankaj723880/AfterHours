# Loopra (AfterHours) — Database Backup & Rollback Runbook

## 1. Automated MongoDB Atlas Backups (Recommended)
1. **Enable Cloud Backups** in MongoDB Atlas (`Cluster > Backup`):
   - **M0 (Free Tier):** Atlas does not include automated Cloud Backups on M0; schedule a weekly `mongodump` job (see Section 2) and store encrypted snapshots in private S3 / GCS / Backblaze B2.
   - **M10+ (Production Tier):** Enable **Continuous Cloud Backup** with Point-in-Time Recovery (PITR) and retain daily snapshots for 7–30 days.
2. **Test Restores Monthly:** Restore a snapshot into a staging cluster and verify `users`, `auditlogs`, `siteconfigs`, and `reviews` collection counts.

---

## 2. Manual Backup (`mongodump`) & Restore (`mongorestore`)

> Never commit `.gz` or `.archive` database dumps to Git. Keep `MONGODB_URI` in environment variables only.

### Create Compressed Backup
```bash
mongodump --uri="$MONGODB_URI" --archive="loopra-backup-$(date +%F).archive.gz" --gzip
```

### Restore Full Database
```bash
mongorestore --uri="$MONGODB_URI" --archive="loopra-backup-YYYY-MM-DD.archive.gz" --gzip --drop
```

### Restore Single Collection (e.g., `users` or `siteconfigs`)
```bash
mongorestore --uri="$MONGODB_URI" --archive="loopra-backup-YYYY-MM-DD.archive.gz" --gzip --nsInclude="afterhours.users"
```

---

## 3. Application & Deployment Rollback

### Backend (Render)
1. Open **Render Dashboard > `afterhours-zvic` > Events / Deploys**.
2. Select the last known-good deploy and click **Rollback to this deploy**.
3. Verify `/api/health/live` and `/api/health/ready` return `200 OK`.
4. Note: In-memory caches (`captionsCache`, `rateLimitBuckets`, key pool cache) reset automatically on Render restart and warm up lazily from MongoDB/APIs.

### Frontend (Vercel)
1. Open **Vercel Dashboard > Project > Deployments**.
2. Locate the previous healthy production deployment, open the `...` menu, and select **Instant Rollback**.

### CMS Configuration Rollback
- Loopra stores versioned CMS snapshots in MongoDB (`ContentVersion` collection). Use the Admin Dashboard CMS History tab to revert to a previous published configuration without redeploying.
