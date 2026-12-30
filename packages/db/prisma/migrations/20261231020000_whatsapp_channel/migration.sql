-- Timeline entries for the customer page's contact buttons: WhatsApp as a channel,
-- and an entry saved the moment someone presses Call, WhatsApp or SMS.
ALTER TYPE "Channel" ADD VALUE 'WHATSAPP';
ALTER TYPE "Outcome" ADD VALUE 'STARTED';
