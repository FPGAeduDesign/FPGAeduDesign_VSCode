library ieee;
use ieee.std_logic_1164.all;
entity gate_tb is end entity;
architecture test of gate_tb is
    signal a, b, clk : std_logic := '0';
    signal reset : std_logic := '1';
    signal bus_in : std_logic_vector(3 downto 0) := "0101";
    signal and_out, q : std_logic;
    signal bus_out : std_logic_vector(3 downto 0);
begin
    dut : entity work.gate_demo port map (a, b, bus_in, clk, reset, and_out, bus_out, q);
    clk <= not clk after 5 ns;
    process
    begin
        b <= '1';
        wait for 12 ns;
        reset <= '0';
        a <= '1';
        wait for 10 ns;
        assert and_out = '1' and bus_out = "1010" and q = '1' severity failure;
        a <= '0';
        wait for 10 ns;
        assert and_out = '0' and q = '0' severity failure;
        report "PASS: entradas, bus y registro";
        std.env.stop;
        wait;
    end process;
end architecture;
