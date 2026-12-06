"use client";
import dynamic from "next/dynamic";

const TripApp = dynamic(() => import("@/components/TripApp"), {
  ssr: false,
  loading: () => (
    <div className="loading">
      <div className="loading-title">HOLIDAY RUN</div>
      <div className="loading-bar"><i /></div>
    </div>
  ),
});

export default function ClientApp() {
  return <TripApp />;
}
