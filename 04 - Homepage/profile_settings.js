const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const profilePhotoInput = document.getElementById("profile-photo-input");
const profilePhotoPreview = document.getElementById("profile-photo-preview");
const removeProfilePhotoInput = document.querySelector('input[name="remove_photo"]');
const profileBannerInput = document.getElementById("profile-banner-input");
const profileBannerPreview = document.getElementById("profile-banner-preview");
const removeProfileBannerInput = document.querySelector('input[name="remove_banner"]');
const profileImageMessage = document.getElementById("profile-image-message");

const originalAvatarHtml = profilePhotoPreview ? profilePhotoPreview.innerHTML : "";
const originalBannerImage = profileBannerPreview ? profileBannerPreview.style.backgroundImage : "";
let photoObjectUrl = null;
let bannerObjectUrl = null;

function showImageMessage(message) {
    if (!profileImageMessage) return;
    profileImageMessage.textContent = message;
    profileImageMessage.hidden = message === "";
}

function validateImage(file) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return "Use a JPG, PNG, or WebP image.";
    if (file.size > MAX_IMAGE_BYTES) return "Choose an image that is 2 MB or smaller.";
    return "";
}

function showDefaultAvatar() {
    if (!profilePhotoPreview) return;
    const letter = document.createElement("span");
    letter.textContent = profilePhotoPreview.dataset.initial || "";
    profilePhotoPreview.replaceChildren(letter);
}

profilePhotoInput?.addEventListener("change", () => {
    const file = profilePhotoInput.files?.[0];
    if (!file || !profilePhotoPreview) return;

    const error = validateImage(file);
    if (error) {
        profilePhotoInput.value = "";
        showImageMessage(error);
        return;
    }
    showImageMessage("");

    if (removeProfilePhotoInput) removeProfilePhotoInput.checked = false;

    if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
    photoObjectUrl = URL.createObjectURL(file);
    const image = document.createElement("img");
    image.alt = "Selected profile photo preview";
    image.src = photoObjectUrl;
    profilePhotoPreview.replaceChildren(image);
});

removeProfilePhotoInput?.addEventListener("change", () => {
    if (!profilePhotoPreview) return;
    showImageMessage("");
    if (removeProfilePhotoInput.checked) {
        if (profilePhotoInput) profilePhotoInput.value = "";
        showDefaultAvatar();
    } else {
        profilePhotoPreview.innerHTML = originalAvatarHtml;
    }
});

profileBannerInput?.addEventListener("change", () => {
    const file = profileBannerInput.files?.[0];
    if (!file || !profileBannerPreview) return;

    const error = validateImage(file);
    if (error) {
        profileBannerInput.value = "";
        showImageMessage(error);
        return;
    }
    showImageMessage("");

    if (removeProfileBannerInput) removeProfileBannerInput.checked = false;

    if (bannerObjectUrl) URL.revokeObjectURL(bannerObjectUrl);
    bannerObjectUrl = URL.createObjectURL(file);
    profileBannerPreview.style.backgroundImage = `url("${bannerObjectUrl}")`;
});

removeProfileBannerInput?.addEventListener("change", () => {
    if (!profileBannerPreview) return;
    showImageMessage("");
    if (removeProfileBannerInput.checked) {
        if (profileBannerInput) profileBannerInput.value = "";
        profileBannerPreview.style.backgroundImage = "";
    } else {
        profileBannerPreview.style.backgroundImage = originalBannerImage;
    }
});

window.addEventListener("pagehide", () => {
    if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
    if (bannerObjectUrl) URL.revokeObjectURL(bannerObjectUrl);
});