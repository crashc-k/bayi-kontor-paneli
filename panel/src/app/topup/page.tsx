import { redirect } from "next/navigation";

// Eski yer tutucu yol (README'de geçiyor): yurtiçi yükleme sayfasına yönlendirir.
export default function Page() {
  redirect("/domestic");
}
