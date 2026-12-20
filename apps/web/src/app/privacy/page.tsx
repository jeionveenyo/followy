import { LegalPage } from "@/components/legal-page";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <h2>Your customers&apos; data</h2>
      <p>Customer names, phone numbers, emails, addresses, notes and voice summaries belong to your brand. They are encrypted with a key unique to your brand and kept apart from every other brand in the database. Followy&apos;s owner console cannot read them: it only sees how many customers and agents you have, for billing.</p>
      <h2>What we collect about you</h2>
      <ul>
        <li>Your brand name, your name, email and phone, to run your account.</li>
        <li>Invoices and payment screenshots you upload, to confirm payments.</li>
        <li>Sign-in and export records, shown to you in your access log.</li>
      </ul>
      <h2>Voice notes</h2>
      <p>Speech is turned into text in your browser. We store the short text summary, not the audio.</p>
      <h2>Sharing</h2>
      <p>We never sell or share your data. We use a hosting provider in Singapore to run the service.</p>
      <h2>Deleting data</h2>
      <p>Brand admins can delete customers at any time. To close your account and delete everything, ask us and we will remove it permanently.</p>
    </LegalPage>
  );
}
