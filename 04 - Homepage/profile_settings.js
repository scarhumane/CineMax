const profilePhotoInput = document.getElementById("profile-photo-input");
const profilePhotoPreview = document.getElementById("profile-photo-preview");
const removeProfilePhotoInput = document.querySelector('input[name="remove_photo"]');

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
