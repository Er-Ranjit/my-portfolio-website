/* ==========================================
   D01: INITIALIZE LIVE MATRIX CONTROLS
   ========================================== */

document.addEventListener("DOMContentLoaded", () => {
    // Dynamic Element Selection Hooks
    const searchInput = document.querySelector(".search-box input");
    const categoryButtons = document.querySelectorAll(".cat-btn");
    const blogCards = document.querySelectorAll(".grid-card");
    const featuredCard = document.querySelector(".featured-card");
    const exploreBtn = document.querySelector(".explore-btn");

    /* ==========================================
       D02: LIVE KEYWORD LOOKUP ENGINE
       ========================================== */
    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            const searchTerm = e.target.value.toLowerCase().trim();

            blogCards.forEach((card) => {
                const title = card.querySelector("h4").textContent.toLowerCase();
                const description = card.querySelector("p").textContent.toLowerCase();

                // Agar title ya description search key se match karein
                if (title.includes(searchTerm) || description.includes(searchTerm)) {
                    card.style.display = "flex";
                } else {
                    card.style.display = "none";
                }
            });

            // Agar user kuch specific search kar raha ho toh Featured Banner hide karein
            if (featuredCard) {
                if (searchTerm.length > 0) {
                    featuredCard.style.display = "none";
                } else {
                    featuredCard.style.display = "flex";
                }
            }
        });
    }

    /* ==========================================
       D03: PILL BUTTON CATEGORY INTERPOLATOR
       ========================================== */
    categoryButtons.forEach((button) => {
        button.addEventListener("click", () => {
            // Purane buttons se active state classes remove karein
            categoryButtons.forEach((btn) => btn.classList.remove("active"));
            button.classList.add("active");

            const selectedCategory = button.textContent.trim().toLowerCase();

            blogCards.forEach((card) => {
                const cardCategoryElement = card.querySelector(".card-category");
                const cardCategory = cardCategoryElement ? cardCategoryElement.textContent.trim().toLowerCase() : "";

                // Matrix check conditions
                if (selectedCategory === "all" || cardCategory === selectedCategory) {
                    card.style.display = "flex";
                } else {
                    card.style.display = "none";
                }
            });

            // Category matching framework for upper Featured post banner
            if (featuredCard) {
                const featuredCategory = featuredCard.querySelector(".card-category").textContent.trim().toLowerCase();
                if (selectedCategory === "all" || featuredCategory === selectedCategory) {
                    featuredCard.style.display = "flex";
                } else {
                    featuredCard.style.display = "none";
                }
            }
        });
    });

    /* ==========================================
       D04: SMOOTH ANCHOR LINK FLUID SCROLL
       ========================================== */
    if (exploreBtn) {
        exploreBtn.addEventListener("click", (e) => {
            e.preventDefault();
            const targetId = exploreBtn.getAttribute("href");
            const targetSection = document.querySelector(targetId);
            
            if (targetSection) {
                targetSection.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    }
});
