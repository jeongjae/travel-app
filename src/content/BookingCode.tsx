import { useState } from 'react';
import type { ContentRevision, PlanVersion } from '../contracts/v2';

type Booking = Extract<ContentRevision, { kind: 'booking' }>;

/** 활동에 연결된 예약. 연결은 활동의 `bookingIds`나 예약의 `activityIds` 어느 쪽에 있어도 된다. */
export function bookingsOfItem(item: PlanVersion['items'][number], catalog: readonly ContentRevision[]) {
  return catalog.filter(
    (content): content is Booking =>
      content.kind === 'booking' &&
      (item.bookingIds.includes(content.entityId) || content.payload.activityIds.includes(item.activityId)),
  );
}

function CodeButton({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // 복사를 막은 브라우저에서도 번호는 화면에 보이므로 그대로 둔다.
      setCopied(false);
    }
  }
  return (
    <button
      type="button"
      className="confirmation-code"
      aria-label={`${title} 확인번호 복사`}
      onClick={() => void copy()}
    >
      <span className="muted">확인번호</span> <strong>{code}</strong>
      <span className="muted" role="status">
        {copied ? ' · 복사됨' : ' · 복사'}
      </span>
    </button>
  );
}

/** 취소하지 않은 예약의 확인번호를 누르면 복사되는 단추로 보인다. 번호가 없으면 아무것도 없다. */
export function ConfirmationCodes({ bookings }: { bookings: readonly Booking[] }) {
  return bookings.map((booking) => {
    const code = booking.payload.privateDetails?.confirmationCode;
    return code && booking.payload.status !== 'cancelled' ? (
      <CodeButton key={booking.entityId} title={booking.payload.title} code={code} />
    ) : null;
  });
}
