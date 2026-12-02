ALTER TABLE "Auction"
    ADD COLUMN "originalParticipationDeadline" TIMESTAMP(3),
    ADD COLUMN "participationDeadline" TIMESTAMP(3),
    ADD COLUMN "participationExtendedAt" TIMESTAMP(3),
    ADD COLUMN "usesPublicationBasedSchedule" BOOLEAN;

CREATE INDEX "Auction_status_participationDeadline_idx"
    ON "Auction"("status", "participationDeadline");
