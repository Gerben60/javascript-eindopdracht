// js/components/pot.js

let potIdCounter = 0; // Globally scoped to this file

class Pot {
    constructor() {
        this.id = `pot-${potIdCounter++}`; // Unique ID for each pot
        this.ingredients = []; // Array to store Ingredient instances
        this.isMixed = false;  // Flag to track if the pot has been mixed
        this.mixedColor = null; // Stores the final mixed color (e.g., "rgb(x,y,z)")
        this.element = null; // Will store the DOM element reference once created
    }

    /**
     * Genereert het HTML-element voor de pot.
     * Sets the draggable attribute for drag-and-drop functionality.
     * @returns {HTMLElement} Het DOM-element van de pot.
     */
    createElement() {
        const potDiv = document.createElement('div');
        potDiv.classList.add('pot');
        potDiv.dataset.potId = this.id; // Custom data attribute for easy lookup
        potDiv.setAttribute('draggable', 'true'); // Make pots draggable

        potDiv.innerHTML = `
            <div class="pot-top"></div>
            <div class="pot-body">
                <span class="pot-label">Pot #${this.id.split('-')[1]}</span>
                <div class="pot-contents">
                    <!-- Ingredient thumbnails will be inserted here -->
                </div>
            </div>
            <div class="pot-bottom"></div>
        `;
        // Store the reference to the created DOM element in the instance
        this.element = potDiv;
        return potDiv;
    }

    /**
     * Adds an ingredient to the pot's ingredient list.
     * Validation (max ingredients, mixing speed match) is handled externally (e.g., in app.js).
     * @param {Ingredient} ingredient Het Ingredient object to add.
     */
    addIngredient(ingredient) {
        this.ingredients.push(ingredient);
        this.updateContentsDisplay(); // Update the visual representation of ingredients in the pot
        console.log(`Ingrediënt ${ingredient.id} succesvol toegevoegd aan pot ${this.id}.`);
    }

    /**
     * Updates the visual display of ingredients inside the pot's body.
     * Displays small color thumbnails for each ingredient.
     * Clears them once the pot is mixed to show the final color.
     */
    updateContentsDisplay() {
        if (!this.element) {
            console.error(`Pot met ID ${this.id} heeft geen gekoppeld DOM-element. Kan inhoud niet bijwerken.`);
            return;
        }

        const potContentsDiv = this.element.querySelector('.pot-contents');
        if (potContentsDiv) { // Ensure the pot-contents div exists
            potContentsDiv.innerHTML = ''; // Clear current content

            // Only show thumbnails if the pot is not yet mixed
            if (!this.isMixed) {
                this.ingredients.forEach(ingredient => {
                    const ingredientThumb = document.createElement('div');
                    ingredientThumb.classList.add('ingredient-thumb');
                    let displayColor = '';
                    if (ingredient.color.type === 'rgb') {
                        const { r, g, b } = ingredient.color.value;
                        displayColor = `rgb(${r}, ${g}, ${b})`;
                    } else if (ingredient.color.type === 'hsl') {
                        // HSLToRGB is assumed to be globally available from colorConverter.js
                        const { h, s, l } = ingredient.color.value;
                        displayColor = `hsl(${h}, ${s}%, ${l}%)`;
                    }
                    ingredientThumb.style.backgroundColor = displayColor;
                    ingredientThumb.title = `Snelheid: ${ingredient.mixingSpeed}, Tijd: ${ingredient.minMixingTime / 1000}s, Structuur: ${ingredient.structure}`;
                    potContentsDiv.appendChild(ingredientThumb);
                });
                // Update the pot's label to show ingredient count
                this.element.querySelector('.pot-label').textContent = `Pot (${this.ingredients.length} Ing.)`;
            } else {
                // If mixed, clear thumbnails and update label to "Gemixt Pot" (handled in app.js after mix)
                // The background color of pot-body will show the mixed color
                this.element.querySelector('.pot-label').textContent = 'Gemixt Pot';
            }
        }
    }

    /**
     * Calculates the effective mixing time for this pot.
     * It is determined by the highest minimum mixing time among its ingredients.
     * @returns {number} The calculated mixing time in milliseconds.
     */
    calculateMixingTime() {
        if (this.ingredients.length === 0) {
            return 0; // No ingredients, no mixing time
        }
        // The pot's mixing time is the highest 'minMixingTime' of its ingredients
        return this.ingredients.reduce((max, ing) => Math.max(max, ing.minMixingTime), 0);
    }

    /**
     * Calculates the final mixed color of the pot based on its ingredients.
     * Uses a simple average RGB mixing model.
     * @returns {string} A CSS RGB string (e.g., "rgb(123, 45, 67)").
     */
    calculateMixedColor() {
        if (this.ingredients.length === 0) {
            return 'rgb(255, 255, 255)'; // Default to white if no ingredients
        }

        let totalR = 0;
        let totalG = 0;
        let totalB = 0;

        this.ingredients.forEach(ingredient => {
            let rgbValue;
            if (ingredient.color.type === 'rgb') {
                rgbValue = ingredient.color.value;
            } else {
                // Assumes HSLToRGB function is globally available from colorConverter.js
                rgbValue = HSLToRGB(ingredient.color.value.h, ingredient.color.value.s, ingredient.color.value.l);
            }
            totalR += rgbValue.r;
            totalG += rgbValue.g;
            totalB += rgbValue.b;
        });

        const avgR = Math.round(totalR / this.ingredients.length);
        const avgG = Math.round(totalG / this.ingredients.length);
        const avgB = Math.round(totalB / this.ingredients.length);

        return `rgb(${avgR}, ${avgG}, ${avgB})`;
    }
}
