import { LegalPage } from "@/components/legal-page";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service">
      <h2>The service</h2>
      <p>Followy is a customer follow-up tool for e-commerce brands. You (the brand) own the customer data you put into it. We provide the software.</p>
      <h2>Free trial and billing</h2>
      <ul>
        <li>Every new brand gets a free trial from the day the account is activated (7 days unless we tell you otherwise).</li>
        <li>When the trial ends we issue a monthly invoice: a base fee per brand plus a fee for each active agent. Prices are shown on our website and in Billing.</li>
        <li>You have 7 days to pay each invoice by bank transfer. Upload the transfer screenshot in Billing; the payment shows as pending until we confirm it.</li>
        <li>A new invoice is issued every month on the same date. If an invoice stays unpaid after its due date, we may pause the account until it is paid. Your data is kept while the account is paused.</li>
      </ul>
      <h2>Your responsibilities</h2>
      <p>Only add customers you have a lawful reason to contact, keep your logins private, and make sure your agents use Followy properly. Don&apos;t use Followy for spam or anything illegal.</p>
      <h2>Ending the service</h2>
      <p>You can stop at any time. Export your data first; on request we delete your brand and all its data for good.</p>
      <h2>Liability</h2>
      <p>We work hard to keep Followy running and your data safe, but the service is provided as is. Our total liability is limited to the fees you paid in the last three months.</p>
    </LegalPage>
  );
}
