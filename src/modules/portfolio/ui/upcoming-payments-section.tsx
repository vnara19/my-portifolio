import { getUpcomingPayments } from "../application/upcoming-payments";
import { UpcomingPayments } from "./upcoming-payments";
export async function UpcomingPaymentsSection({ asOf }: { asOf: string }) {
  return <UpcomingPayments data={await getUpcomingPayments(asOf)}/>;
}
