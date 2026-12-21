import { redirect } from "next/navigation";

export default function AdminAnalyticsRedirect() {
  redirect("/dashboard/admin");
}
