import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paymentWindowEnd,isUpcomingPayment} from '@/modules/portfolio/domain/payment-window';
test('all upcoming payment kinds use the same inclusive 30-day future window',()=>{
 assert.equal(paymentWindowEnd('2026-12-29'),'2027-01-28');
 assert.equal(paymentWindowEnd('2028-02-01'),'2028-03-02');
 for(const kind of ['DIVIDEND','COUPON','REDEMPTION']){
  assert.equal(isUpcomingPayment('2026-12-29','2026-12-29'),false,kind);
  assert.equal(isUpcomingPayment('2026-12-30','2026-12-29'),true,kind);
  assert.equal(isUpcomingPayment('2027-01-28','2026-12-29'),true,kind);
  assert.equal(isUpcomingPayment('2027-01-29','2026-12-29'),false,kind);
 }
});
