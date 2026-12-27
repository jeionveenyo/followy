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
      <h2>Courier files and connections</h2>
      <p>When you upload a courier file or connect a courier&apos;s API, Followy reads the parcels and adds them to your customers. The file is kept encrypted until it is read, then deleted. Courier API keys are stored encrypted with your brand&apos;s own key.</p>
      <p>If you ask us to, we can upload a file or connect a courier for you. The owner console can add this data to your account, but it can&apos;t open your customers, orders, uploaded files or saved keys afterwards. It only shows counts, such as how many parcels came in. A file you send us yourself is of course visible to the person who uploads it for you.</p>
      <h2>AI</h2>
      <p>We use Claude, an AI service by Anthropic, in two places. To find the right columns in an Excel or CSV file, it gets the column names and status words, not the customers. To write a customer&apos;s first history, it gets that customer&apos;s parcel counts, amounts, dates and courier names, without the name, phone, address or products.</p>
      <p>PDFs and photos can only be read as a whole, so if you upload one, Claude receives everything on it, including names and phone numbers. Use an Excel or CSV export if you don&apos;t want that.</p>
      <h2>Website visits</h2>
      <p>Our public website uses the Meta pixel, which sets cookies and tells Meta which of our pages you visit and when a signup is completed, so we can measure our ads.</p>
      <p>When you sign up on the website, we also tell Meta that you signed up, whether we approved or declined your account (or deleted it before approving it) and when you first pay, so our ads reach businesses that Followy suits. To match this to an ad, we send Meta your email and phone number in hashed (scrambled) form, the Meta cookie IDs, and your IP address and browser type. We never send your password, your brand name or your payment details.</p>
      <p>None of this is used in the brand dashboard, and we never send Meta your customers&apos; data.</p>
      <h2>Sharing</h2>
      <p>We never sell your data, and apart from what is described above we don&apos;t share it. We use a hosting provider in Singapore to run the service, Anthropic for the AI described above, and the couriers you connect yourself.</p>
      <h2>Deleting data</h2>
      <p>Brand admins can delete customers at any time. To close your account and delete everything, ask us and we will remove it permanently.</p>
    </LegalPage>
  );
}
