import { describe, expect, it } from 'vitest';
import { buildUpdateRequest } from '../src/plan-update/request-text';
import { buildFirstPlanRequest, detailSection, prefillFromTrip, RECOMMEND } from '../src/plan-import/first-plan';

describe('첫 일정 요청서', () => {
  it('답하지 않은 추가 질문은 줄을 만들지 않는다', () => {
    expect(detailSection({})).toBe('');
    expect(detailSection({ origin: '   ' })).toBe('');
  });

  it('추천받기가 있으면 읽는 법을 덧붙이고 여러 줄 답은 한 줄로 쓴다', () => {
    const section = detailSection({ food: RECOMMEND, mustVisit: '전망대\n시장' });
    expect(section).toContain('- 반드시 방문할 곳: 전망대 / 시장');
    expect(section).toContain('"추천받기"는');
  });

  it('요청서는 빈 일정 글을 끝에 붙인다', () => {
    const request = buildFirstPlanRequest({ brief: '[기본 조건]', details: {}, exportedText: '# 여행: 가상' });
    expect(request.endsWith('# 여행: 가상')).toBe(true);
    expect(request).toContain('모든 날짜');
    expect(request).not.toContain('바뀐 부분만');
  });

  it('저장한 숙소와 항공 예약만 처음 값으로 가져온다', () => {
    const { answers, details } = prefillFromTrip({
      tripName: '가상 여행',
      startDate: '2027-03-01',
      endDate: '2027-03-02',
      regionNames: [],
      stays: [{ name: '가상 호텔', checkIn: '2027-03-01', checkOut: '2027-03-02' }],
      bookings: [
        { type: 'flight', title: '가상 항공 1', date: '2027-03-01' },
        { type: 'museum', title: '가상 박물관', date: '' },
        // 이름에 air가 든 숙소는 항공편이 아니다.
        { type: '숙소', title: 'Airbnb Fairmont 가상 숙소', date: '2027-03-01' },
      ],
    });
    expect(answers.destination).toBe('가상 여행');
    expect(details.bookedStays).toBe('가상 호텔 (2027-03-01 ~ 2027-03-02)');
    expect(details.bookedFlights).toBe('가상 항공 1 (2027-03-01)');
  });

  it('빈 계획의 고치기 요청서에는 바뀐 부분만 문구가 없다', () => {
    expect(buildUpdateRequest('글', '', true)).not.toContain('바뀐 부분만');
    expect(buildUpdateRequest('글')).toContain('바뀐 부분만');
  });
});
