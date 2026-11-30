const profilePhotoInput = document.getElementById("profile-photo-input");
const profilePhotoPreview = document.getElementById("profile-photo-preview");
const removeProfilePhotoInput = document.querySelector('input[name="remove_photo"]');
const profileBannerInput = document.getElementById("profile-banner-input");
const profileBannerPreview = document.getElementById("profile-banner-preview");
const removeProfileBannerInput = document.querySelector('input[name="remove_banner"]');

profilePhotoInput?.addEventListener("change", () => {
    const file = profilePhotoInput.files?.[0];
    if (!file || !profilePhotoPreview) return;

    if (removeProfilePhotoInput) removeProfilePhotoInput.checked = false;

    const imageUrl = URL.createObjectURL(file);
    const image = document.createElement("img");
    image.alt = "Selected profile photo preview";
    image.src = imageUrl;
    image.onload = () => URL.revokeObjectURL(imageUrl);
    profilePhotoPreview.replaceChildren(image);
});

profileBannerInput?.addEventListener("change", () => {
    const file = profileBannerInput.files?.[0];
    if (!file || !profileBannerPreview) return;

    if (removeProfileBannerInput) removeProfileBannerInput.checked = false;
    const imageUrl = URL.createObjectURL(file);
    profileBannerPreview.style.backgroundImage = `url("${imageUrl}")`;
    const previewImage = new Image();
    previewImage.onload = () => URL.revokeObjectURL(imageUrl);
    previewImage.onerror = () => URL.revokeObjectURL(imageUrl);
    previewImage.src = imageUrl;
});
