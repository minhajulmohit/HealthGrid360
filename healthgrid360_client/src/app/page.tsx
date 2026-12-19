"use client";

import { Footer } from "@/components/shared/Footer";
import { HeroSection } from "@/components/features/home/HeroSection";
import { HowItWorks } from "@/components/features/home/HowItWorks";
import { SpecialtyGrid as DepartmentGrid } from "@/components/features/home/HomeDiscoverySections";
import { TestimonialsAndStats as TrustAndTestimonials } from "@/components/features/home/TestimonialsAndStats";
import { TopRatedDoctors } from "@/components/home/TopRatedDoctors";

export default function Home() {
  return (
    <>
      <main className="flex-1">
        <HeroSection />
        <TopRatedDoctors />
        <DepartmentGrid />
        <HowItWorks />
        <TrustAndTestimonials />
      </main>
      <Footer />
    </>
  );
}
