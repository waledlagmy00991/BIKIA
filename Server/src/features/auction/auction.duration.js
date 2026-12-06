const AUCTION_DAY_MS = 24 * 60 * 60 * 1000;
const MIN_AUCTION_DURATION_DAYS = 1;
const MAX_AUCTION_DURATION_DAYS = 14;

const isValidAuctionDurationDays = (value) =>
    Number.isInteger(value) &&
    value >= MIN_AUCTION_DURATION_DAYS &&
    value <= MAX_AUCTION_DURATION_DAYS;

export {
    AUCTION_DAY_MS,
    MAX_AUCTION_DURATION_DAYS,
    MIN_AUCTION_DURATION_DAYS,
    isValidAuctionDurationDays,
};
