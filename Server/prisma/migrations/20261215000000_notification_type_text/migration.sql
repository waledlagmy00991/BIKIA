DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'UserNotification'
          AND column_name = 'type'
          AND udt_name = 'NotificationType'
    ) THEN
        EXECUTE 'ALTER TABLE "UserNotification" ALTER COLUMN "type" TYPE TEXT USING "type"::TEXT';
    END IF;
END $$;
