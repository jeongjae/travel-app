import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ContentRepository } from '../repository';
import { AssetImage } from './Guide';
import { formatDateRange } from './date-format';
import { buildPrintableSchedule, buildTripIcs, buildTripSummary } from './trip-export';
import './export.css';

type ExportTab = 'schedule' | 'ics' | 'summary';

function safeFileName(name: string) {
  return name.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'trip';
}

/**
 * 더보기 → 내보내기 화면.
 * 1) 일정 인쇄(PDF), 2) 캘린더 파일(.ics), 3) 여행 요약(방문 기록·사진 PDF)을 읽기 전용으로 생성한다.
 * 예약 확인번호·개인 메모는 기본 제외이며, 체크할 때만 포함한다.
 */
export function TripExportPanel({
  repo,
  tripId,
  onBack,
}: {
  repo: ContentRepository;
  tripId: string;
  onBack: () => void;
}) {
  const trip = useLiveQuery(() => repo.get(tripId), [repo, tripId]);
  const [activeTab, setActiveTab] = useState<ExportTab>('schedule');
  const [includePrivate, setIncludePrivate] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState('');

  if (!trip) {
    return (
      <section className="more-page export-page">
        <button type="button" className="back-to-more back-link" onClick={onBack}>
          ‹ 더보기
        </button>
        <h2>내보내기</h2>
        <p className="muted">여행 정보를 불러오는 중입니다.</p>
      </section>
    );
  }

  const options = { includePrivate };
  const schedule = buildPrintableSchedule(trip, options);
  const icsResult = buildTripIcs(trip, options);
  const summary = buildTripSummary(trip, options);
  const period = formatDateRange(trip.header.startDate, trip.header.endDate);

  function downloadIcs() {
    const blob = new Blob([icsResult.ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeFileName(trip!.header.name)}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloadMessage(
      `캘린더 파일(.ics)을 내려받았습니다. 시각 있는 활동 ${icsResult.includedCount}건이 들어 있습니다.`,
    );
  }

  return (
    <section className="more-page export-page">
      <button type="button" className="back-to-more back-link" onClick={onBack}>
        ‹ 더보기
      </button>
      <h2>내보내기</h2>

      <div className="export-controls">
        <div className="segment-control export-tabs" role="tablist" aria-label="내보내기 종류">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedule'}
            onClick={() => setActiveTab('schedule')}
          >
            일정 인쇄(PDF)
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'ics'} onClick={() => setActiveTab('ics')}>
            캘린더(.ics)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            onClick={() => setActiveTab('summary')}
          >
            여행 요약
          </button>
        </div>

        <label className="export-privacy-toggle">
          <input
            type="checkbox"
            checked={includePrivate}
            onChange={(event) => setIncludePrivate(event.target.checked)}
          />
          예약 확인번호·개인 메모 포함
        </label>
        <p className="muted">기본값은 제외입니다. 체크할 때만 예약 확인번호와 개인 메모가 내보내기에 들어갑니다.</p>
      </div>

      {activeTab === 'schedule' ? (
        <>
          <div className="button-row export-actions">
            <button type="button" className="primary" onClick={() => window.print()}>
              일정 인쇄 · PDF 저장
            </button>
          </div>
          <article className="export-sheet" aria-label="일정 인쇄 미리보기">
            <header className="export-sheet-head">
              <h3>{schedule.tripName}</h3>
              <p className="muted">{period}</p>
              {schedule.tripNotes.map((note, index) => (
                <p key={index}>여행 메모: {note}</p>
              ))}
            </header>
            {schedule.days.map((day) => (
              <section key={day.dayId} className="export-day">
                <h4>
                  {day.heading}
                  {day.title ? ` · ${day.title}` : ''}
                </h4>
                {day.stays.map((stay) => (
                  <p key={stay.stayId} className="muted">
                    숙소: {stay.baseText}
                    {stay.bookingSecret ? ` · 확인번호: ${stay.bookingSecret}` : ''}
                  </p>
                ))}
                {day.items.length ? (
                  <ol className="export-item-list">
                    {day.items.map((item) => (
                      <li key={item.activityId}>
                        <strong>
                          {item.timeLabel} · {item.title}
                        </strong>
                        {item.places.length ? <p className="muted">장소: {item.places.join(', ')}</p> : null}
                        {item.summary ? <p>{item.summary}</p> : null}
                        {item.menuText ? <p className="muted">식사·메뉴: {item.menuText}</p> : null}
                        {item.reservationText ? <p className="muted">예약: {item.reservationText}</p> : null}
                        {item.executionNote ? <p>{item.executionNote}</p> : null}
                        {item.bookingSecrets.map((secret, idx) => (
                          <p key={idx} className="muted">
                            예약 확인번호: {secret}
                          </p>
                        ))}
                        {item.privateNotes.map((note, idx) => (
                          <p key={idx} className="muted">
                            메모: {note}
                          </p>
                        ))}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted">계획된 활동이 없습니다.</p>
                )}
                {day.dayNotes.map((note, idx) => (
                  <p key={idx} className="muted">
                    날짜 메모: {note}
                  </p>
                ))}
              </section>
            ))}
          </article>
        </>
      ) : null}

      {activeTab === 'ics' ? (
        <section className="export-ics-card" aria-label="캘린더 파일 내보내기">
          <h3>캘린더 파일 (.ics)</h3>
          <p>
            시각이 있는 활동 <strong>{icsResult.includedCount}건</strong>을 내보냅니다.
            {icsResult.timeZone ? ` (시간대: ${icsResult.timeZone})` : ''}
          </p>
          {icsResult.skippedUntimedCount > 0 ? (
            <p className="notice" role="status">
              시각이 없는 활동 {icsResult.skippedUntimedCount}건은 캘린더 파일에서 빠집니다.
            </p>
          ) : (
            <p className="muted">시각이 없는 활동이 없습니다.</p>
          )}
          <div className="button-row export-actions">
            <button type="button" className="primary" disabled={icsResult.includedCount === 0} onClick={downloadIcs}>
              캘린더 파일(.ics) 내려받기
            </button>
          </div>
          {downloadMessage ? (
            <p className="notice" role="status">
              {downloadMessage}
            </p>
          ) : null}
        </section>
      ) : null}

      {activeTab === 'summary' ? (
        <>
          <div className="button-row export-actions">
            <button type="button" className="primary" onClick={() => window.print()}>
              여행 요약 인쇄 · PDF 저장
            </button>
          </div>
          <article className="export-sheet" aria-label="여행 요약 미리보기">
            <header className="export-sheet-head">
              <h3>{summary.tripName} · 여행 요약</h3>
              <p className="muted">
                {period} · 방문·예정 외 기록 {summary.totalVisits}건 · 사진 {summary.totalPhotos}장
              </p>
            </header>
            {summary.totalVisits === 0 && summary.days.length ? (
              <p className="muted">아직 방문 기록이 없어 계획 일정을 요약했습니다.</p>
            ) : null}
            {summary.days.length ? (
              summary.days.map((day) => (
                <section key={day.date} className="export-day">
                  <h4>
                    {day.heading}
                    {day.planned.length ? ' · 계획' : ''}
                  </h4>
                  {day.planned.length ? (
                    <ol className="export-item-list">
                      {day.planned.map((item) => (
                        <li key={item.activityId}>
                          <strong>
                            {item.timeLabel} · {item.title}
                          </strong>
                          {item.places.length ? <p className="muted">장소: {item.places.join(', ')}</p> : null}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <ol className="export-item-list">
                      {day.records.map((record) => (
                        <li key={record.recordId}>
                          <strong>
                            {record.timeLabel} · {record.title}
                          </strong>
                          {record.placeName ? <p className="muted">장소: {record.placeName}</p> : null}
                          {record.note ? <p>{record.note}</p> : null}
                          {record.photos.length ? (
                            <div className="export-photo-grid">
                              {record.photos.map((photo) => (
                                <AssetImage
                                  key={photo.original.entityId}
                                  repo={repo}
                                  tripId={tripId}
                                  assetId={(photo.thumbnail ?? photo.original).entityId}
                                  alt={photo.original.payload.title}
                                  hideWhenMissing
                                  eager
                                />
                              ))}
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              ))
            ) : (
              <p className="muted">계획한 일정도 방문 기록도 없습니다.</p>
            )}
          </article>
        </>
      ) : null}
    </section>
  );
}
