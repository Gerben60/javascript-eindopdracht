// js/components/ingredient.js

let ingredientIdCounter = 0; // Global counter for ingredients

class Ingredient {
    /**
     * @param {number} minMixingTime - Minimale mengtijd in milliseconden.
     * @param {number} mixingSpeed - Mengsnelheid (1-5).
     * @param {{type: string, value: {r:number,g:number,b:number}|{h:number,s:number,l:number}}} color - Kleur van het ingrediënt.
     * @param {string} structure - Structuur van het ingrediënt (glad, korrelig, grof korrelig, slijmerig).
     */
    constructor(minMixingTime, mixingSpeed, color, structure) {
        this.id = `ingredient-${ingredientIdCounter++}`;
        this.minMixingTime = minMixingTime;
        this.mixingSpeed = mixingSpeed;
        this.color = color; // Stored as RGB or HSL object
        this.structure = structure;
    }

    /**
     * Genereert het HTML-element voor het ingrediënt.
     * Stelt de achtergrondkleur in op basis van het kleurtype (RGB of HSL).
     * Past tekstkleur aan voor leesbaarheid.
     * @returns {HTMLElement} Het DOM-element van het ingrediënt.
     */
    createElement() {
        const ingredientDiv = document.createElement('div');
        ingredientDiv.classList.add('ingredient');
        ingredientDiv.dataset.ingredientId = this.id;
        ingredientDiv.setAttribute('draggable', 'true');

        // Voeg structuurklasse toe voor visuele effecten
        if (this.structure) {
            // Vervang spaties door koppeltekens voor CSS-klassen
            ingredientDiv.classList.add(this.structure.replace(/\s/g, '-'));
        }

        let displayColor = '';
        if (this.color.type === 'rgb') {
            const { r, g, b } = this.color.value;
            displayColor = `rgb(${r}, ${g}, ${b})`;
        } else if (this.color.type === 'hsl') {
            const { h, s, l } = this.color.value;
            // Directe CSS HSL string is prima voor moderne browsers
            displayColor = `hsl(${h}, ${s}%, ${l}%)`;
        } else {
            // Fallback voor onbekende kleurtypen
            displayColor = 'gray';
        }
        ingredientDiv.style.backgroundColor = displayColor;

        // Bepaal tekstkleur voor leesbaarheid op basis van de waargenomen lichtheid
        let textColor = 'white';
        // Dit is een simpele heuristiek; kan complexer worden gemaakt
        if (this.color.type === 'hsl') {
            // Als de lichtheid (L) van HSL hoog is, gebruik dan donkere tekst
            if (this.color.value.l > 60) {
                textColor = 'black';
            }
        } else if (this.color.type === 'rgb') {
            // Geschatte waargenomen lichtheid met YIQ-formule
            const brightness = (this.color.value.r * 299 + this.color.value.g * 587 + this.color.value.b * 114) / 1000;
            // Als de helderheid hoog is, gebruik dan donkere tekst
            if (brightness > 180) {
                textColor = 'black';
            }
        }
        ingredientDiv.style.color = textColor;


        ingredientDiv.innerHTML = `
            <div class="ingredient-info">
                Snelheid: ${this.mixingSpeed}<br>
                Tijd: ${this.minMixingTime / 1000}s<br>
                Structuur: ${this.structure}
            </div>
        `;
        return ingredientDiv;
    }
}