"use client";

import { useEffect, useState } from "react";
import { FAVORITES_EVENT, readFavorites } from "@/lib/listings/favorites";
import { logAction } from "@/lib/log";
import ListingCard from "@/components/marketplace/listings/ListingCard";

export default function DashboardTabs({ labels }) {
  const [tab, setTab] = useState("overview");
  const [favorites, setFavorites] = useState([]);

  const showOverview = () => {
    setTab("overview");
    logAction("dashboard.tab", { tab: "overview" });
  };

  const showFavorites = () => {
    setTab("favorites");
    logAction("dashboard.tab", {
      tab: "favorites",
      count: favorites.length,
    });
  };

  useEffect(() => {
    const sync = () => setFavorites(readFavorites());
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener("bikia-auth-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener("bikia-auth-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return (
    <>
      <div className="dash-tabs" role="tablist" aria-label={labels.title}>
        <button type="button" role="tab" aria-selected={tab === "overview"} onClick={showOverview}>
          {labels.overview}
        </button>

        <button type="button" role="tab" aria-selected={tab === "favorites"} onClick={showFavorites}>
          {labels.favorites}
          <span>{favorites.length}</span>
        </button>
      </div>
      {tab === "overview" ? (
        <div className="dash-grid">
          {labels.stats.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </div>
          ))}
        </div>
      ) : favorites.length ? (
        <ul className="dash-favorites-grid">
          {favorites.map((listing) => (
            <ListingCard key={listing.id} listing={listing} labels={labels.card} />
          ))}
        </ul>
      ) : (
        <p className="dash-favorites-empty">{labels.empty}</p>
      )}
    </>
  );
}
