'use client';

import { useRouter } from 'next/navigation';
import InspectionAction from '@/components/marketplace/shared/InspectionAction/InspectionAction';
import { logAction } from '@/lib/log';
import { requestInspection as requestInspectionApi } from '@/api/inspections';

export default function AuctionInspectionAction({ auction, viewerInspection }) {
  const router = useRouter();

  const requestAuctionInspection = async () => {
    try {
      const payload = await requestInspectionApi({
        action: 'request',
        auctionId: String(auction.id),
      });
      logAction('auctions.inspectionRequest', { id: String(auction.id), fee: payload?.data?.fee });
      router.refresh();
      return { ok: true, inspection: payload?.data };
    } catch (err) {
      const code = err?.data?.code ??
        (String(err?.message ?? '').includes('BAME') ? 'insufficientBalance' : 'unavailableService');
      return { ok: false, code };
    }
  };

  return <InspectionAction title={auction.title} inspection={viewerInspection} onRequest={requestAuctionInspection} targetType="auction" />;
}
