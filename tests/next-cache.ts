// Pengganti "next/cache" saat pengujian: di luar Next.js, "use cache" tidak berlaku, jadi fungsi cache cukup no-op.
// Setiap panggilan updateTag dicatat agar uji bisa memeriksa aksi yang mengubah data referensi.

export const tagDiperbarui: string[] = [];
export const cacheLife = () => {};
export const cacheTag = () => {};
export const updateTag = (tag: string) => {
  tagDiperbarui.push(tag);
};
export const refresh = () => {};
export const revalidatePath = () => {};
