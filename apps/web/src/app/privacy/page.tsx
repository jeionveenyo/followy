import { LegalPage } from "@/components/legal-page";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <h2>Your customers&apos; data</h2>
      <p>Customer names, phone numbers, emails, addresses, notes and voice summaries belong to your brand. They are encrypted with a key unique to your brand and kept apart from every other brand in the database. Followy&apos;s owner console cannot read them: it only sees how many customers and agents you have, for billing.</p>
      <h2>What we collect about you</h2>
      <ul>
        <li>Your brand name, Facebook page or website link, your name, email and phone, to run your account.</li>
        <li>Invoices and payment screenshots you upload, to confirm payments.</li>
        <li>Sign-in and export records, shown to you in your access log.</li>
      </ul>
      <h2>Voice notes</h2>
      <p>Speech is turned into text in your browser. We store the short text summary, not the audio.</p>
      <h2>Website visits</h2>
      <p>Our public website uses the Meta pixel, which sets cookies and tells Meta which of our pages you visit and when a signup is completed, so we can measure our ads.</p>
      <p>When you sign up on the website, we also tell Meta that you signed up, whether we approved or declined your account (or deleted it before approving it) and when you first pay, so our ads reach businesses that Followy suits. To match this to an ad, we send Meta your email and phone number in hashed (scrambled) form, the Meta cookie IDs, and your IP address and browser type. We never send your password, your brand name or your payment details.</p>
      <p>None of this is used in the brand dashboard, and we never send Meta your customers&apos; data.</p>
      <h2>Sharing</h2>
      <p>We never sell your data, and apart from what is described above we don&apos;t share it. We use a hosting provider in Singapore to run the service.</p>
      <h2>Deleting data</h2>
      <p>Brand admins can delete customers at any time. To close your account and delete everything, ask us and we will remove it permanently.</p>
    </LegalPage>
  );
}
