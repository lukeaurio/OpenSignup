-- 0002 has an older journal timestamp than 0001 and can be skipped on upgrade.
DO $$
BEGIN
	LOCK TABLE "organizers" IN SHARE ROW EXCLUSIVE MODE;
	IF EXISTS (
		SELECT 1 FROM "organizers"
		GROUP BY lower("email")
		HAVING count(*) > 1
	) THEN
		RAISE EXCEPTION 'Cannot normalize organizer emails: multiple accounts have the same lowercase email. Resolve the accounts manually before upgrading.';
	END IF;
	UPDATE "organizers" SET "email" = lower("email") WHERE "email" != lower("email");
END $$;
